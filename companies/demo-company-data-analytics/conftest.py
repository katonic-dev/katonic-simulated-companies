"""Written by tools/published_copy/write_copy.py of katonic-agent-catalog. Do not edit it here.

Some of this company's tests check the agent packs of the catalogue against it. The packs are not in this
repository, so those tests are left out here. They run in the catalogue: https://github.com/katonic-dev/katonic-agent-catalog
"""

from pathlib import Path

HERE = Path(__file__).resolve().parent

# Files in which every test checks the packs, or which read a pack while they are imported.
collect_ignore = [
    "tests/test_agent_data_standards_and_glossary_qa.py",
    "tests/test_scenarios_page.py",
    "tests/test_workflow_steps.py",
    "tests/test_workflow_steps_analysis_query_check.py",
    "tests/test_workflow_steps_analytics_request_triage.py",
    "tests/test_workflow_steps_business_data_question_answer.py",
    "tests/test_workflow_steps_conflicting_metric_check.py",
    "tests/test_workflow_steps_dashboard_retirement_review.py",
    "tests/test_workflow_steps_dashboard_summary_draft.py",
    "tests/test_workflow_steps_data_governance_council_pack.py",
    "tests/test_workflow_steps_data_platform_cost_breakdown.py",
    "tests/test_workflow_steps_data_product_specification_draft.py",
    "tests/test_workflow_steps_data_quality_incident_brief.py",
    "tests/test_workflow_steps_data_quality_rule_proposal.py",
    "tests/test_workflow_steps_data_quality_scorecard.py",
    "tests/test_workflow_steps_data_set_access_request_check.py",
    "tests/test_workflow_steps_failed_pipeline_run_brief.py",
    "tests/test_workflow_steps_kpi_movement_breakdown.py",
    "tests/test_workflow_steps_lineage_gap_check.py",
    "tests/test_workflow_steps_master_data_match_review.py",
    "tests/test_workflow_steps_metric_definition_draft.py",
    "tests/test_workflow_steps_model_drift_brief.py",
    "tests/test_workflow_steps_model_record_draft.py",
    "tests/test_workflow_steps_model_registry_gap_review.py",
    "tests/test_workflow_steps_new_source_onboarding_plan.py",
    "tests/test_workflow_steps_personal_data_field_check.py",
    "tests/test_workflow_steps_reference_code_list_change_review.py",
    "tests/test_workflow_steps_report_figure_reconciliation.py",
    "tests/test_workflow_steps_schema_change_impact_report.py",
    "tests/test_workflow_steps_schema_change_notice.py",
    "tests/test_workflow_steps_semantic_model_draft.py",
    "tests/test_workflow_steps_sensitive_data_access_recertification.py",
    "tests/test_workflow_steps_table_documentation_draft.py",
    "tests/test_workflow_steps_training_data_datasheet.py",
    "tests/test_workflow_steps_transformation_test_coverage_check.py",
    "tests/test_workflow_steps_trusted_data_asset_finder.py"
]

# Tests that check the packs, in files whose other tests do not.
NEEDS_THE_PACKS = {
    "tests/test_agent_folders.py": [
        "test_a_does_not_say_phrase_is_not_in_the_tests_own_input",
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
    "tests/test_one_company.py": [
        "test_no_id_and_no_prefix_is_shared_with_another_service_of_the_company",
        "test_the_people_only_this_service_names_have_ids_demo_company_does_not_use",
        "test_the_register_is_demo_companys_register"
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
