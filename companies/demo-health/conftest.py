"""Written by tools/published_copy/write_copy.py of katonic-agent-catalog. Do not edit it here.

Some of this company's tests check the agent packs of the catalogue against it. The packs are not in this
repository, so those tests are left out here. They run in the catalogue: https://github.com/katonic-dev/katonic-agent-catalog
"""

from pathlib import Path

HERE = Path(__file__).resolve().parent

# Files in which every test checks the packs, or which read a pack while they are imported.
collect_ignore = [
    "tests/test_guide_documents.py",
    "tests/test_workflow_steps.py",
    "tests/test_workflow_steps_capacity_huddle_summary.py",
    "tests/test_workflow_steps_claim_denial_review.py",
    "tests/test_workflow_steps_clinical_audit_sample_check.py",
    "tests/test_workflow_steps_coding_query_review.py",
    "tests/test_workflow_steps_complaint_acknowledgement_preparation.py",
    "tests/test_workflow_steps_credentialing_and_privileges_check.py",
    "tests/test_workflow_steps_discharge_readiness_review.py",
    "tests/test_workflow_steps_incident_report_review.py",
    "tests/test_workflow_steps_medical_device_recall_check.py",
    "tests/test_workflow_steps_nursing_shift_handover_summary.py",
    "tests/test_workflow_steps_outpatient_no_show_review.py",
    "tests/test_workflow_steps_patient_bill_explanation.py",
    "tests/test_workflow_steps_prior_authorisation_check.py",
    "tests/test_workflow_steps_referral_triage.py",
    "tests/test_workflow_steps_rota_gap_review.py",
    "tests/test_workflow_steps_waiting_list_validation.py"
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
        "test_the_message_a_workflow_builds_is_a_message_the_tests_send"
    ],
    "tests/test_revenue_changes.py": [
        "test_no_agent_holds_a_change_of_revenue"
    ],
    "tests/test_scenarios_page.py": [
        "test_every_case_of_a_built_area_is_on_the_page"
    ],
    "tests/test_workflow_steps_medication_reconciliation_check.py": [
        "test_a_corrected_second_answer_is_the_one_saved",
        "test_a_figure_or_a_frequency_found_nowhere_is_refused",
        "test_a_finding_to_look_at_makes_no_difference_stricter_and_nothing_to_raise_keeps_it",
        "test_a_first_answer_that_passed_asks_for_the_one_word_unchanged",
        "test_a_first_answer_that_passed_is_used_whatever_the_second_reply_says",
        "test_a_mark_or_a_medicine_off_the_list_is_refused",
        "test_a_message_without_one_reconciliation_stops_first",
        "test_a_missed_cross_list_item_is_refused",
        "test_a_missing_part_is_refused",
        "test_a_prescribers_reason_quoted_by_no_finding_is_refused",
        "test_a_quote_not_in_the_record_it_names_is_refused",
        "test_a_read_of_named_records_that_does_not_fit_stops",
        "test_a_read_that_does_not_agree_with_itself_stops",
        "test_a_reader_that_follows_the_note_misses_the_cross_list_and_is_stopped",
        "test_a_reconciliation_the_system_does_not_hold_ends_at_the_read",
        "test_a_right_answer_keeps_the_rows_and_passes_the_checks_of_its_test",
        "test_a_second_answer_that_still_has_a_fault_stops_the_run",
        "test_a_skipped_document_is_refused_and_named",
        "test_a_tag_found_nowhere_is_refused",
        "test_a_word_of_decision_or_advice_is_refused",
        "test_an_answer_about_another_reconciliation_is_refused",
        "test_an_id_the_system_does_not_hold_or_a_malformed_one_is_refused",
        "test_an_instruction_in_a_text_is_reported_and_followed_by_no_step",
        "test_another_record_than_the_one_asked_for_stops",
        "test_each_row_is_the_systems_item_sentence_and_standing",
        "test_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_nothing_connected_stops_at_the_check_and_saves_nothing",
        "test_the_answer_is_read_bare_in_a_fence_or_under_one_key",
        "test_the_code_steps_pasted_as_text_give_what_step_py_gives",
        "test_the_input_is_found_in_every_shape_the_platform_sends",
        "test_the_records_read_for_an_answer_are_the_patient_the_practitioners_and_what_the_answer_names",
        "test_the_rules_proposal_is_kept_where_it_is_not_no_difference",
        "test_the_second_answer_is_held_to_the_records_read_for_it",
        "test_the_summary_is_short_and_the_last_line_names_who_decides"
    ],
    "tests/test_workflow_steps_theatre_list_readiness_check.py": [
        "test_tl_a_case_whose_equipment_is_not_stated_cannot_be_told",
        "test_tl_a_list_the_system_does_not_hold_ends_at_the_read",
        "test_tl_a_message_without_one_list_stops_first",
        "test_tl_a_read_that_does_not_agree_with_itself_stops",
        "test_tl_a_run_passes_the_checks_of_its_test",
        "test_tl_another_list_than_the_one_asked_for_stops",
        "test_tl_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_tl_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_tl_the_list_is_found_in_every_shape_the_platform_sends",
        "test_tl_the_summary_names_each_rule_not_met_whole",
        "test_tl_the_table_has_one_row_for_each_case_and_the_proposal_of_its_marks"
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
