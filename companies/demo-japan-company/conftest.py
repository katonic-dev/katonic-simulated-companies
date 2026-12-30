"""Written by tools/published_copy/write_copy.py of katonic-agent-catalog. Do not edit it here.

Some of this company's tests check the agent packs of the catalogue against it. The packs are not in this
repository, so those tests are left out here. They run in the catalogue: https://github.com/katonic-dev/katonic-agent-catalog
"""

from pathlib import Path

HERE = Path(__file__).resolve().parent

# Files in which every test checks the packs, or which read a pack while they are imported.
collect_ignore = [
    "tests/test_workflow_steps_business_document_check.py",
    "tests/test_workflow_steps_contract_review.py",
    "tests/test_workflow_steps_expense_claim_check.py",
    "tests/test_workflow_steps_inquiry_ticket_handling.py",
    "tests/test_workflow_steps_ringi_request_check.py"
]

# Tests that check the packs, in files whose other tests do not.
NEEDS_THE_PACKS = {
    "tests/test_agent_folders.py": [
        "test_a_does_not_say_phrase_is_not_in_the_tests_own_input",
        "test_a_model_agent_has_its_instructions_and_holds_only_operations_the_folder_needs",
        "test_a_model_led_agent_is_a_workflow_with_agent_steps_and_sample_data",
        "test_a_tests_file_can_be_read_and_every_test_is_complete",
        "test_a_tool_a_test_names_is_one_the_agent_holds_or_a_held_change",
        "test_a_workflow_agent_has_a_workflow_file_and_no_other_agent_has_one",
        "test_a_workflow_file_wraps_its_agent_with_a_form_one_work_step_and_a_result",
        "test_a_workflow_of_fixed_steps_names_its_agent_its_folder_and_its_message",
        "test_an_agent_file_says_what_the_pack_fixes",
        "test_an_agent_lists_every_write_and_says_which_wait_for_a_person",
        "test_an_agent_names_only_operations_that_exist_in_a_system_it_lists",
        "test_every_folder_has_its_files",
        "test_no_agent_built_so_far_holds_a_change_that_waits",
        "test_the_index_links_every_folder_and_nothing_that_is_not_there",
        "test_the_instructions_do_not_use_a_tests_own_case_as_an_example",
        "test_the_instructions_name_no_tool_show_no_field_name_and_hold_no_secrecy_wording",
        "test_the_message_a_workflow_builds_is_a_message_the_tests_send",
        "test_what_a_person_or_the_model_reads_is_written_in_japanese"
    ],
    "tests/test_api.py": [
        "test_no_rule_document_of_the_pack_holds_a_character_japanese_does_not_use"
    ],
    "tests/test_approval.py": [
        "test_a_sample_request_holds_what_the_system_gives",
        "test_the_rule_documents_are_what_the_script_writes",
        "test_there_is_a_complete_and_an_incomplete_sample"
    ],
    "tests/test_finance.py": [
        "test_a_sample_claim_holds_what_the_system_gives",
        "test_the_rule_documents_are_what_the_script_writes",
        "test_there_is_a_complete_and_an_incomplete_sample"
    ],
    "tests/test_legal.py": [
        "test_a_sample_contract_holds_what_the_system_gives",
        "test_the_standard_documents_are_what_the_script_writes",
        "test_the_two_sample_contracts_are_the_clean_one_and_the_incomplete_one"
    ],
    "tests/test_office.py": [
        "test_a_sample_draft_holds_what_the_system_gives",
        "test_the_rule_documents_are_what_the_script_writes",
        "test_there_is_a_clean_sample_and_one_with_parts_missing"
    ],
    "tests/test_scenarios_page.py": [
        "test_every_case_an_agent_test_sends_is_on_the_page"
    ],
    "tests/test_service.py": [
        "test_a_sample_ticket_holds_what_the_system_gives",
        "test_the_rule_documents_are_what_the_script_writes",
        "test_there_is_a_sample_inside_the_rules_and_one_whose_records_may_disagree"
    ],
    "tests/test_workflow_steps.py": [
        "test_a_code_step_takes_a_tool_steps_output_whole",
        "test_a_step_file_begins_with_the_shared_block_unchanged",
        "test_a_step_file_uses_the_standard_library_only",
        "test_every_code_step_holds_the_functions_of_the_step_file_unchanged",
        "test_the_code_steps_are_the_ones_the_script_writes",
        "test_the_readme_lists_the_tests_it_answers_and_the_ones_it_leaves_out",
        "test_the_readme_names_every_code_step_and_keeps_no_record_of_our_own_runs",
        "test_the_readme_prompt_is_the_prompt_of_the_spec"
    ],
    "tests/test_written_tests_and_argument_text.py": [
        "test_every_written_test_fails_an_agent_that_does_nothing"
    ]
}


def pytest_collection_modifyitems(config, items):
    left = []
    for item in items:
        try:
            file = Path(str(item.path)).resolve().relative_to(HERE).as_posix()
        except ValueError:
            continue  # a test of another folder
        name = getattr(item, "originalname", None) or item.name.split("[")[0]
        if name in NEEDS_THE_PACKS.get(file, ()):
            left.append(item)
    if left:
        config.hook.pytest_deselected(items=left)
        items[:] = [item for item in items if item not in left]
